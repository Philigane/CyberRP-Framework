function characters(alphabet: string, count: number, random: () => number): string {
  return Array.from({ length: count }, () => alphabet[Math.floor(random() * alphabet.length)]).join('');
}

export function newPlate(taken: (p: string) => boolean, random: () => number = Math.random): string {
  let plate: string;
  do {
    plate = `NC-${characters('0123456789', 4, random)}-${characters('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 2, random)}`;
  } while (taken(plate));
  return plate;
}

export function newSerial(taken: (s: string) => boolean, random: () => number = Math.random): string {
  let serial: string;
  do {
    serial = `CH-${characters('0123456789ABCDEF', 4, random)}-${characters('0123456789ABCDEF', 4, random)}`;
  } while (taken(serial));
  return serial;
}
