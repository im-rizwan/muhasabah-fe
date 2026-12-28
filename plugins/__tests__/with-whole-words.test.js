/* global it, expect */
const app = require('../../app.json');
const { keepWords } = require('../with-whole-words');

it('tells Android’s text view to break lines as they were measured', () => {
  const theme = { $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }, item: [{ $: { name: 'colorPrimary' }, _: '#fff' }] };
  // Twice, as when the project is made again over an earlier one
  const { resources } = keepWords(keepWords({ resources: { $: {}, style: [theme] } }));
  const items = (name) => resources.style.filter((s) => s.$.name === name).flatMap((s) => s.item.map((i) => [i.$.name, i._]));
  expect(resources.style).toHaveLength(2);
  expect(items('AppTheme')).toEqual([['colorPrimary', '#fff'], ['android:textViewStyle', '@style/MuhasabahText']]);
  expect(items('MuhasabahText')).toEqual([['android:useBoundsForWidth', 'false']]);
});

it('is in the build', () => expect(app.expo.plugins).toContain('./plugins/with-whole-words'));
