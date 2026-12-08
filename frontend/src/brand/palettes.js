/**
 * The brand colours a user can pick in Settings. The interface colours for each
 * live in index.css under [data-brand]; this file has what the mark, the app
 * icons and the browser bar need. Keep the two in step.
 */
export const DEFAULT_BRAND = 'danphe';

export const BRANDS = {
  danphe: {
    name: 'Danphe',
    hint: 'Teal, copper',
    cover: '#0c4a55',
    deep: '#07323a',
    string: '#e8913a',
    bar: { light: '#0c4a55', dark: '#0a3d46' },
  },
  ink: {
    name: 'Ink',
    hint: 'Navy, marigold',
    cover: '#1f2b5b',
    deep: '#151e42',
    string: '#f2a93b',
    bar: { light: '#1f2b5b', dark: '#1b2550' },
  },
  marigold: {
    name: 'Marigold',
    hint: 'Yellow, black',
    cover: '#f2a93b',
    deep: '#d98e1f',
    string: '#1f1916',
    bar: { light: '#f2a93b', dark: '#d9952f' },
  },
  maroon: {
    name: 'Maroon',
    hint: 'Red, marigold',
    cover: '#7e1f24',
    deep: '#5e1519',
    string: '#f2a93b',
    bar: { light: '#7e1f24', dark: '#5c171b' },
  },
};

export const brandOf = (id) => BRANDS[id] || BRANDS[DEFAULT_BRAND];
