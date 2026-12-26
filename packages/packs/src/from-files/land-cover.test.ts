import { expect, test } from 'vitest';
import { coverMapOf, coverMapping, coverSource } from './land-cover.ts';

test(
  'a published map of land cover is known by its name, and each of its numbers is one kind of ground',
  { tags: ['format'] },
  () => {
    const known = {
      'ESA_WorldCover_10m_2021_v200_N39E024_Map.tif': 'worldcover',
      'ESA_WorldCover_10m_2021_v200_N39E024_InputQuality.tif': null,
      '34T_2023.tif': 'io-lulc',
      '34T_20200101-20210101.tif': 'io-lulc',
      '34T_2023_dem.tif': null,
      // Both names in one: the numbers are those of CLCplus.
      'Corine_CLCplus_2021.tif': 'clcplus',
      'U2018_CLC2018_V2020_20u1.tif': 'corine',
      'g100_clc12_V18_5.tif': 'corine',
      'CLC2018ACC_V2018_20.tif': 'corine',
      'CorineLandCover2018.tif': 'corine',
      'corinella.tif': null,
    };
    for (const [name, map] of Object.entries(known))
      expect([name, coverMapOf([name], 8)]).toEqual([name, map]);
    // The name counts before the title, and only CORINE has numbers of more than 8 bits.
    expect(coverMapOf(['CLCplus_2021.tif', 'CORINE Land Cover Plus'], 8)).toBe('clcplus');
    expect(coverMapOf(['34T_2023.tif'], 'more')).toBeNull();
    expect(coverMapOf(['w001001.adf', 'U2018_CLC2018'], 'more')).toBe('corine');

    const codes = (map: Parameters<typeof coverMapping>[0]): string => coverMapping(map);
    expect(codes('worldcover')).toBe(
      '[10,10]=10;[20,20]=20;[30,30]=30;[40,40]=40;[50,50]=50;[60,60]=60;[70,70]=70;[80,80]=80;[90,90]=90;[95,95]=95;[100,100]=100;DEFAULT=0',
    );
    expect(codes('io-lulc')).toBe(
      '[1,1]=80;[2,2]=10;[3,3]=30;[4,4]=90;[5,5]=40;[6,6]=20;[7,7]=50;[8,8]=60;[9,9]=70;[11,11]=110;DEFAULT=0',
    );
    expect(codes('clcplus')).toBe(
      '[1,1]=50;[2,4]=10;[5,5]=20;[6,6]=30;[7,7]=40;[8,8]=100;[9,9]=60;[10,10]=80;[11,11]=70;[253,253]=80;DEFAULT=0',
    );
    // The numbers 1 to 44 and the codes 111 to 523 of CORINE say the same, class by class.
    const rows = codes('corine')
      .split(';')
      .map((row) => /^\[(\d+),(\d+)\]=(\d+)$/.exec(row)?.slice(1).map(Number) ?? [])
      .filter((row) => row.length === 3);
    const codeOf = (n: number) => rows.find(([from = 0, to = 0]) => n >= from && n <= to)?.[2];
    const classes = [
      ...[111, 112, 121, 122, 123, 124, 131, 132, 133, 141, 142, 211, 212, 213, 221, 222, 223, 231],
      ...[241, 242, 243, 244, 311, 312, 313, 321, 322, 323, 324, 331, 332, 333, 334, 335, 411, 412],
      ...[421, 422, 423, 511, 512, 521, 522, 523],
    ];
    expect(classes.map((_, i) => codeOf(i + 1))).toEqual(classes.map(codeOf));

    // The year of the file, not of the zip around it.
    const shown = '2026 maps.zip › ESA_WorldCover_10m_2021_v200_N39E024_Map.tif';
    expect(coverSource('worldcover', shown).attribution).toContain('Sentinel data (2021)');
  },
);
