import { expect, test } from 'vitest';
import { recogniseSheet } from './recognise.ts';

const head = (...parts: (string | number[])[]): Uint8Array =>
  Buffer.concat(parts.map((part) => Buffer.from(part as string, 'latin1')));

test(
  'a sheet is known by its first bytes, and a drawing by the program that has to save it',
  { tags: ['security'] },
  () => {
    const cases: readonly (readonly [string, Uint8Array])[] = [
      ['pdf', head('\n\n%PDF-1.7\n')],
      ['png', head([0x89], 'PNG\r\n', [0x1a], '\n')],
      ['jpeg', head([0xff, 0xd8, 0xff, 0xe0])],
      ['tiff', head('II*', [0, 8, 0, 0, 0])],
      ['tiff', head('MM', [0], '+')],
      ['bmp', head('BM', [1, 2, 3, 4])],
      ['webp', head('RIFF', [1, 2, 3, 4], 'WEBPVP8 ')],
      ['tiles', head('SQLite format 3', [0])],
      ['pmtiles', head('PMTiles', [3], '\n'.repeat(91), [4])],
      ['unknown', head('PMTiles', [3], '\n'.repeat(91), [1])],
      ['coreldraw', head('RIFF', [1, 2, 3, 4], 'CDRDvrsn')],
      ['coreldraw', head('PK', [3, 4], 'content/riffData.cdr')],
      ['opendocument', head('PK', [3, 4], 'mimetypeapplication/vnd.oasis.opendocument.graphics')],
      [
        'opendocument',
        head(
          '<?xml version="1.0"?><office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0">',
        ),
      ],
      // What GDAL would follow to other files, whatever the file is called.
      ['unknown', head('<VRTDataset><SourceFilename>/etc/passwd</SourceFilename></VRTDataset>')],
      ['unknown', head('PK', [3, 4], 'word/document.xml')],
      ['unknown', head()],
    ];
    expect(cases.map(([, bytes]) => recogniseSheet(bytes))).toEqual(cases.map(([kind]) => kind));
  },
);
