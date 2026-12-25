/** "Noa" from "Noa Barak". */
export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] || name.trim();
}

/**
 * What to call each person in a row too narrow for a whole name.
 *
 * First names, because that is what friends use and "Noa pays you" is a
 * sentence where "Noa Barak pays y…" is not. Two people in the same list who
 * share one get their last initial as well, and if that is no help either,
 * everything: on a screen about money, a short name that could be either of
 * two people is worse than a long one.
 */
export function shortNames(people: { id: string; name: string }[]): Map<string, string> {
  const unique = [...new Map(people.map((person) => [person.id, person])).values()];
  const initialed = (name: string) => {
    const last = name.trim().split(/\s+/).slice(1).pop();
    return last ? `${firstNameOf(name)} ${[...last][0]}.` : firstNameOf(name);
  };
  const clashes = (person: { id: string; name: string }, as: (name: string) => string) =>
    unique.some(
      (other) =>
        other.id !== person.id && as(other.name).toLowerCase() === as(person.name).toLowerCase()
    );

  return new Map(
    unique.map((person) => [
      person.id,
      !clashes(person, firstNameOf)
        ? firstNameOf(person.name)
        : !clashes(person, initialed)
          ? initialed(person.name)
          : person.name.trim(),
    ])
  );
}
