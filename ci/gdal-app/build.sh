#!/usr/bin/env bash
# ci/gdal-app/build.sh: builds the GDAL that ships in the application, for Linux and for Windows, on Linux.
#
# Everything comes from source, each file named in sources.lock by its SHA-256, with one compiler (Zig's
# Clang) for both systems: Linux binaries that need no more than glibc 2.35 (Ubuntu 22.04), Windows x64
# binaries that need nothing but the system. Only the drivers that the pack builder uses are in it, and
# no network code at all. GEOS stays a library of its own (LGPL), which a user may replace; it shows only its
# C functions.
#
# Needs: curl, sha256sum, tar, python3, cmake, ninja or make, and a C compiler of the host (SQLite and
# PROJ run a program of their own while they are built).
#
# Usage:  bash ci/gdal-app/build.sh <linux|windows> [--jobs <n>]
#   prints the folder of the result as its last line:
#   $MILTIADIS_TOOLS/gdal-app/<key>/<system>/  with the programs, their libraries and licences/
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
base="${MILTIADIS_TOOLS:-$HOME/.local/share/miltiadis-tools}/gdal-app"
fail() { echo "gdal-app: $*" >&2; exit 1; }
say() { echo "gdal-app: $*" >&2; }

system="${1:-}"; jobs="$(nproc)"
[ "${2:-}" = --jobs ] && jobs="${3:?}"
case "$system" in
  linux) target=x86_64-linux-gnu.2.35 cmake_system=Linux exe= ;;
  windows) target=x86_64-windows-gnu cmake_system=Windows exe=.exe ;;
  *) fail "usage: build.sh <linux|windows> [--jobs <n>]" ;;
esac

key="${GDAL_APP_KEY:-$(cat "$here/sources.lock" "$here/build.sh" "$here"/*.patch | sha256sum | cut -c1-16)}"
out="$base/$key/$system"
if [ -f "$out/.complete" ]; then echo "$out"; exit 0; fi
downloads="$base/downloads"; src="$base/$key/src"; work="$base/$key/work-$system"; prefix="$work/prefix"
mkdir -p "$downloads" "$src" "$prefix"

# Sources: checked, then unpacked once for both systems.
while read -r sum name url; do
  case "$sum" in '' | '#'*) continue ;; esac
  file="$downloads/$sum"
  if ! echo "$sum  $file" | sha256sum --check --status 2>/dev/null; then
    curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 --output "$file.part" "$url" || fail "download of $url failed"
    echo "$sum  $file.part" | sha256sum --check --status || { rm -f "$file.part"; fail "checksum mismatch for $url"; }
    mv "$file.part" "$file"
  fi
  [ -d "$src/$name" ] && continue
  rm -rf "$src/$name.part"; mkdir "$src/$name.part"
  if [ "$name" = zig ]; then python3 -I -m zipfile -e "$file" "$src/$name.part"; chmod +x "$src/$name.part/ziglang/zig"
  else tar -xf "$file" -C "$src/$name.part" --strip-components=1 --exclude='*/autotest/*' --exclude='*/tests/data/*'; fi
  if [ "$name" = gdal ]; then
    for p in "$here"/*.patch; do patch --quiet --strip=1 --directory "$src/$name.part" <"$p"; done
  fi
  mv "$src/$name.part" "$src/$name"
done <"$here/sources.lock"

zig="$src/zig/ziglang/zig"
# Nothing of the machine that builds is found: pkg-config looks into the result alone.
export PKG_CONFIG_LIBDIR="$prefix/lib/pkgconfig"
export ZIG_GLOBAL_CACHE_DIR="$base/zig-cache" ZIG_LOCAL_CACHE_DIR="$base/zig-cache"
tool() { printf '#!/bin/sh\nexec "%s" %s "$@"\n' "$zig" "$2" >"$work/$1"; chmod +x "$work/$1"; }
# The names of source files in the result do not say where it was built. Three default folders of the build
# still stand in GDAL's library; README.md says what overrides them.
map="-ffile-prefix-map=$base/$key="
tool cc "cc -target $target $map"; tool c++ "c++ -target $target $map"; tool ar ar; tool ranlib ranlib; tool rc rc
cat >"$work/toolchain.cmake" <<T
set(CMAKE_SYSTEM_NAME $cmake_system)
set(CMAKE_SYSTEM_PROCESSOR x64)
set(CMAKE_C_COMPILER "$work/cc")
set(CMAKE_CXX_COMPILER "$work/c++")
set(CMAKE_AR "$work/ar" CACHE FILEPATH "")
set(CMAKE_RANLIB "$work/ranlib" CACHE FILEPATH "")
set(CMAKE_RC_COMPILER "$work/rc")
set(CMAKE_FIND_ROOT_PATH "$prefix")
set(CMAKE_FIND_ROOT_PATH_MODE_PROGRAM NEVER)
set(CMAKE_FIND_ROOT_PATH_MODE_LIBRARY ONLY)
set(CMAKE_FIND_ROOT_PATH_MODE_INCLUDE ONLY)
set(CMAKE_FIND_ROOT_PATH_MODE_PACKAGE ONLY)
T

# Builds and installs one CMake project: name, then its options.
build() {
  local name="$1"; shift
  [ ! -f "$work/$name.done" ] || return 0
  say "$system: $name"
  cmake -S "$src/$name${sub:-}" -B "$work/$name" -DCMAKE_TOOLCHAIN_FILE="$work/toolchain.cmake" \
    -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$prefix" -DCMAKE_INSTALL_LIBDIR=lib \
    -DCMAKE_POSITION_INDEPENDENT_CODE=ON -DBUILD_TESTING=OFF -DCMAKE_{SHARED,EXE}_LINKER_FLAGS=-s \
    -DCMAKE_BUILD_WITH_INSTALL_RPATH=ON -DCMAKE_INSTALL_RPATH='$ORIGIN' "$@" >"$work/$name.log" 2>&1 &&
    cmake --build "$work/$name" --parallel "$jobs" ${goals:+--target $goals} >>"$work/$name.log" 2>&1 ||
    { tail -40 "$work/$name.log" >&2; fail "$name failed (log: $work/$name.log)"; }
  [ -n "${goals:-}" ] || cmake --install "$work/$name" >>"$work/$name.log" 2>&1 || fail "install of $name failed"
  touch "$work/$name.done"
}

# SQLite: the amalgamation and a shell for the host are made once, then the library without the full
# text index (CVE-2026-154739 is in it). SQLITE_OMIT_LOAD_EXTENSION must not be set: GDAL takes SQLite's
# functions from the table for extensions, which that option leaves empty. GDAL is built without
# OGR_SQLITE_ALLOW_LOAD_EXTENSIONS instead, so nothing can make it load one.
if [ ! -x "$src/sqlite/host/sqlite3" ]; then
  say "sqlite amalgamation"
  mkdir -p "$src/sqlite/host"
  (cd "$src/sqlite/host" && CC=cc ../configure --disable-tcl && make sqlite3.c && make sqlite3) >"$src/sqlite.log" 2>&1 ||
    { tail -20 "$src/sqlite.log" >&2; fail "sqlite failed"; }
fi
say "$system: sqlite"
mkdir -p "$prefix/include" "$prefix/lib"
"$work/cc" -O2 -fPIC -DSQLITE_ENABLE_RTREE -DSQLITE_ENABLE_COLUMN_METADATA -DSQLITE_DQS=0 \
  -DSQLITE_THREADSAFE=1 -c "$src/sqlite/host/sqlite3.c" -o "$work/sqlite3.o"
"$work/ar" rcs "$prefix/lib/libsqlite3.a" "$work/sqlite3.o"
cp "$src/sqlite/host/sqlite3.h" "$src/sqlite/src/sqlite3ext.h" "$prefix/include/"

# GDAL brings copies of these five, some of them years old (libpng 1.6.43, zlib 1.3.1), so they are built
# from their current releases.
build zlib -DZLIB_BUILD_SHARED=OFF -DZLIB_BUILD_TESTING=OFF -DZLIB_BUILD_MINIZIP=OFF
# One name on both systems, and never a shared library beside it.
for l in "$prefix/lib/libzs.a" "$prefix/lib/libzlibstatic.a"; do [ ! -f "$l" ] || mv "$l" "$prefix/lib/libz.a"; done
z=(-DZLIB_INCLUDE_DIR="$prefix/include" -DZLIB_LIBRARY="$prefix/lib/libz.a" -DZLIB_USE_STATIC_LIBS=ON)
build png -DPNG_SHARED=OFF -DPNG_TESTS=OFF -DPNG_TOOLS=OFF "${z[@]}"
build jpeg -DENABLE_SHARED=OFF -DWITH_TURBOJPEG=OFF -DWITH_SIMD=OFF -DWITH_TOOLS=OFF -DWITH_TESTS=OFF
build lerc -DBUILD_SHARED_LIBS=OFF
# Its header asks who links the static library to say so; without that Windows looks for a DLL.
grep -q '^#define LERC_STATIC' "$prefix/include/Lerc_c_api.h" || sed -i '1i #define LERC_STATIC' "$prefix/include/Lerc_c_api.h"
sub=/build/cmake build zstd -DZSTD_BUILD_SHARED=OFF -DZSTD_BUILD_PROGRAMS=OFF -DZSTD_BUILD_TESTS=OFF -DZSTD_LEGACY_SUPPORT=OFF -DZSTD_MULTITHREAD_SUPPORT=OFF
build jsonc -DBUILD_SHARED_LIBS=OFF -DBUILD_APPS=OFF -DDISABLE_WERROR=ON
sub=/expat build expat -DEXPAT_SHARED_LIBS=OFF -DEXPAT_BUILD_TOOLS=OFF -DEXPAT_BUILD_EXAMPLES=OFF -DEXPAT_BUILD_TESTS=OFF -DEXPAT_BUILD_DOCS=OFF
build webp -DBUILD_SHARED_LIBS=OFF -DWEBP_BUILD_{ANIM_UTILS,CWEBP,DWEBP,GIF2WEBP,IMG2WEBP,VWEBP,WEBPINFO,WEBPMUX,EXTRAS}=OFF
build geos -DBUILD_SHARED_LIBS=OFF -DBUILD_GEOSOP=OFF -DBUILD_BENCHMARKS=OFF -DBUILD_DOCUMENTATION=OFF
# GEOS's own build makes two shared libraries that pass C++ streams to each other. With the C++ runtime
# inside each of them that crashes, so both halves go into one library whose only door is the C interface.
if [ ! -f "$work/geos-c.done" ]; then
  whole=(-shared -s -Wl,--whole-archive "$prefix/lib/libgeos_c.a" -Wl,--no-whole-archive "$prefix/lib/libgeos.a")
  if [ "$system" = linux ]; then
    echo '{ global: GEOS*; initGEOS*; finishGEOS*; local: *; };' >"$work/geos.map"
    "$work/c++" "${whole[@]}" -Wl,-soname,libgeos_c.so.1 -Wl,--version-script="$work/geos.map" -o "$prefix/lib/libgeos_c.so.1"
    ln -sf libgeos_c.so.1 "$prefix/lib/libgeos_c.so"
  else
    python3 -I - "$prefix/include/geos_c.h" >"$work/geos.def" <<'P'
import re, sys
print("EXPORTS")
print("\n".join(sorted(set(re.findall(r"GEOS_DLL[\s*]*(\w+)\s*\(", open(sys.argv[1]).read())))))
P
    mkdir -p "$prefix/bin"
    "$work/c++" "${whole[@]}" "$work/geos.def" -Wl,--out-implib,"$prefix/lib/libgeos_c.dll.a" -o "$prefix/bin/libgeos_c.dll"
  fi
  # So that GDAL finds the shared library and nothing else.
  rm -r "$prefix/lib/libgeos_c.a" "$prefix/lib/libgeos.a" "$prefix/lib/cmake/GEOS"
  touch "$work/geos-c.done"
fi
build proj -DBUILD_SHARED_LIBS=OFF -DBUILD_APPS=OFF -DENABLE_TIFF=OFF -DENABLE_CURL=OFF \
  -DEMBED_RESOURCE_FILES=ON -DUSE_ONLY_EMBEDDED_RESOURCE_FILES=ON -DEXE_SQLITE3="$src/sqlite/host/sqlite3" \
  -DSQLite3_INCLUDE_DIR="$prefix/include" -DSQLite3_LIBRARY="$prefix/lib/libsqlite3.a"
# What a planner's own files may be, beside what GDAL always has (GeoTIFF, VRT, Shapefile, GeoJSON), and the
# writers that the builder needs. RAW stands for some thirty old formats; the runner leaves out those that
# nobody needs (README.md).
drivers=(); for d in AAIGRID AIGRID BMP DTED ERS GSG HFA JPEG KMLSUPEROVERLAY MBTILES NITF PNG RAW SAGA SRTMHGT USGSDEM WEBP XYZ; do drivers+=("-DGDAL_ENABLE_DRIVER_$d=ON"); done
for d in AVC CSV DGN DXF FLATGEOBUF GML GPKG GPX KML MVT OPENFILEGDB OSM PMTILES SQLITE TAB; do drivers+=("-DOGR_ENABLE_DRIVER_$d=ON"); done
# Names in old Greek encodings: glibc converts them on Linux, the system on Windows.
iconv=(); [ "$system" = windows ] || iconv=(-DGDAL_USE_ICONV=ON -DIconv_IS_BUILT_IN=ON -DIconv_LIBRARY=c)
programs="gdalinfo ogrinfo gdalwarp gdal_contour ogr2ogr"
# GDAL links WebP but not the library that WebP itself needs, so that one goes to the end of the link line.
# The variable replaces CMake's own list, which for Windows names libraries of the system.
extra="$prefix/lib/libsharpyuv.a"
[ "$system" = linux ] || extra+=" -lkernel32 -luser32 -lshell32 -lole32 -loleaut32 -luuid -ladvapi32 -lws2_32"
# On Windows a library shows every name that is not hidden, the atexit() of the C runtime among them, which
# each program has too. An object that holds nothing but the order to leave it out goes into the library.
only_shared=()
if [ "$system" = windows ]; then
  echo '__asm__(".section .drectve,\"yn\"\n.ascii \" -exclude-symbols:atexit\"\n.text\n");' >"$work/hide.c"
  "$work/cc" -c "$work/hide.c" -o "$work/hide.o"
  only_shared=(-DCMAKE_SHARED_LINKER_FLAGS="-s $work/hide.o")
fi
goals="GDAL $programs gdal_app" build gdal "${only_shared[@]}" "${iconv[@]}" -DOGR_SQLITE_ALLOW_LOAD_EXTENSIONS=OFF -DCMAKE_C_STANDARD_LIBRARIES="$extra" -DCMAKE_CXX_STANDARD_LIBRARIES="$extra" -DBUILD_SHARED_LIBS=ON -DBUILD_PYTHON_BINDINGS=OFF -DBUILD_JAVA_BINDINGS=OFF -DBUILD_CSHARP_BINDINGS=OFF \
  -DGDAL_BUILD_OPTIONAL_DRIVERS=OFF -DOGR_BUILD_OPTIONAL_DRIVERS=OFF -DGDAL_USE_EXTERNAL_LIBS=OFF -DGDAL_USE_INTERNAL_LIBS=ON \
  -DGDAL_USE_{GIF,OPENCAD,JPEG12}_INTERNAL=OFF -DGDAL_USE_{ZLIB,PNG,JPEG,LERC,JSONC}=ON -DGDAL_USE_{ZLIB,PNG,JPEG,LERC,JSONC}_INTERNAL=OFF "${z[@]}" \
  -DGDAL_ENABLE_PLUGINS=OFF "${drivers[@]}" \
  -DGDAL_USE_GEOS=ON -DGDAL_USE_SQLITE3=ON -DGDAL_USE_EXPAT=ON -DGDAL_USE_WEBP=ON -DGDAL_USE_ZSTD=ON -DGDAL_USE_CURL=OFF \
  -DEMBED_RESOURCE_FILES=ON -DUSE_ONLY_EMBEDDED_RESOURCE_FILES=ON

# The result: programs and libraries in one folder, where each finds the others, and the licences.
rm -rf "$out.part"; mkdir -p "$out.part/licences"
for p in $programs gdal; do cp "$work/gdal/apps/$p$exe" "$out.part/"; done
if [ "$system" = linux ]; then
  # Under the names that the loader asks for; the links beside them are not needed.
  for l in "$work/gdal/libgdal.so.39" "$prefix/lib/libgeos_c.so.1"; do cp -L "$l" "$out.part/"; done
else
  cp "$work/gdal"/*gdal*.dll "$prefix/bin/libgeos_c.dll" "$out.part/"
fi
while read -r name file; do cat "$src/$name/$file" >>"$out.part/licences/$name.txt"; done <<'L'
gdal LICENSE.TXT
proj COPYING
geos COPYING
expat expat/COPYING
webp COPYING
sqlite LICENSE.md
zlib LICENSE
png LICENSE
jpeg LICENSE.md
jpeg README.ijg
lerc LICENSE
lerc NOTICE
zstd LICENSE
jsonc COPYING
L
# Parts inside GDAL, PROJ and GEOS whose notice stands only at the head of their files.
echo 'fast_float (in GDAL): copyright 2021 The fast_float authors, MIT licence. The text of that licence is in gdal.txt.' >"$out.part/licences/parts.txt"
for f in gdal/frmts/gtiff/libtiff/tiff.h gdal/ogr/ogrsf_frmts/shape/shapelib/shapefil.h \
  gdal/third_party/libdivide/libdivide.h gdal/apps/argparse/argparse.hpp \
  proj/include/proj/internal/lru_cache.hpp proj/include/proj/internal/vendor/nlohmann/json.hpp \
  geos/src/deps/ryu/ryu.h geos/include/geos/vend/json.hpp; do
  printf '\n==== %s\n' "$f"
  awk '/^#(ifndef|define|include|pragma once)/ { if (seen) exit; next } NF { seen = 1 } seen' "$src/$f" | head -60
done >>"$out.part/licences/parts.txt"
cp "$src/zig/ziglang/LICENSE" "$out.part/licences/zig.txt"
# What the LGPL asks to be said, beside its text: which GEOS this is, and where its source is.
read -r sum _ url < <(grep ' geos ' "$here/sources.lock")
cat >"$out.part/licences/geos-notice.txt" <<N
This software uses GEOS (https://libgeos.org), in the file $(cd "$out.part" && ls libgeos_c.*).
GEOS is covered by the GNU Lesser General Public License, version 2.1: geos.txt.
Its source, unchanged: $url
SHA-256 of that file: $sum
You may replace the file with a GEOS of your own that has the same C interface.
N
# The C++ runtime of the compiler, and on Windows the C start-up code, are inside the files above.
cp "$src/zig/ziglang/lib/libcxx/LICENSE.TXT" "$out.part/licences/libcxx.txt"
cp "$src/zig/ziglang/lib/libunwind/LICENSE.TXT" "$out.part/licences/libunwind.txt"
[ "$system" = linux ] || cp "$src/zig/ziglang/lib/libc/mingw/COPYING" "$out.part/licences/mingw-w64.txt"
# The one file that GDAL looks for on the disk although its data is embedded; without it each start warns.
mkdir "$out.part/data"; cp "$src/gdal/gcore/data/tms_NZTM2000.json" "$out.part/data/"
touch "$out.part/.complete"
rm -rf "$out"; mv "$out.part" "$out"
echo "$out"
