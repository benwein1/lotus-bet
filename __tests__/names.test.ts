import { firstNameOf, shortNames } from '../src/lib/names';

const p = (id: string, name: string) => ({ id, name });

describe('firstNameOf', () => {
  it('takes the first word', () => {
    expect(firstNameOf('Noa Barak')).toBe('Noa');
    expect(firstNameOf('  Noa ')).toBe('Noa');
    expect(firstNameOf('')).toBe('');
  });
});

describe('shortNames', () => {
  it('uses first names while they are enough', () => {
    const names = shortNames([p('1', 'Noa Barak'), p('2', 'Dan Katz')]);
    expect(names.get('1')).toBe('Noa');
    expect(names.get('2')).toBe('Dan');
  });

  it('adds an initial only to the people who need one', () => {
    const names = shortNames([p('1', 'Noa Barak'), p('2', 'noa Segal'), p('3', 'Dan Katz')]);
    expect(names.get('1')).toBe('Noa B.');
    expect(names.get('2')).toBe('noa S.');
    expect(names.get('3')).toBe('Dan');
  });

  it('gives up on shortening when the initial clashes too', () => {
    const names = shortNames([p('1', 'Noa Barak'), p('2', 'Noa Ben-Ami')]);
    expect(names.get('1')).toBe('Noa Barak');
    expect(names.get('2')).toBe('Noa Ben-Ami');
  });

  it('does not count somebody listed twice as a clash with themselves', () => {
    expect(shortNames([p('1', 'Noa Barak'), p('1', 'Noa Barak')]).get('1')).toBe('Noa');
  });
});
