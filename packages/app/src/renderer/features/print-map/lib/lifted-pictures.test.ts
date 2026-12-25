import { expect, test } from 'vitest';
import { svg } from '@/shared/lib/index.ts';
import { picturesIn, withAddresses } from './lifted-pictures.ts';

test(
  'a picture that several shapes show goes beside the page once, and no address of the page holds one',
  { tags: ['security'] },
  async () => {
    const [arrow, dots] = ['data:image/png;base64,AQID', 'data:image/png;base64,BAU='];
    const nodes = [
      svg('image', { href: arrow, width: 4 }),
      svg('g', {}, svg('image', { href: arrow }), svg('image', { href: dots })),
      svg('text', {}, { text: `<image href="${dots}"/>` }),
    ];
    const pictures = picturesIn(nodes);
    expect([...pictures.keys()]).toEqual([arrow, dots]);
    const bytes = await Promise.all([...pictures.values()].map((each) => each.arrayBuffer()));
    expect(bytes.map((each) => [...new Uint8Array(each)])).toEqual([
      [1, 2, 3],
      [4, 5],
    ]);
    const page = withAddresses(
      nodes,
      new Map([
        [arrow, '1-0'],
        [dots, '1-1'],
      ]),
    ).join('');
    expect(page).not.toMatch(/<image[^>]*data:/);
    expect(page.match(/(?<=<image )href="[^"]*"/g)).toEqual([
      'href="1-0"',
      'href="1-0"',
      'href="1-1"',
    ]);
    // What a person wrote stays as it was written.
    expect(page).toContain(`&lt;image href=&quot;${dots}&quot;/&gt;`);
  },
);
