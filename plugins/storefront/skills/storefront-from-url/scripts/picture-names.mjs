/** A short name for every file, without a content hash. Names that would collide keep their whole one. */
export function pictureNames(files) {
  const short = (name) => name.replace(/\.\w+$/, '').replace(/_[0-9a-f]{10}$/, '');
  const count = new Map();
  // The disk of a Mac does not tell names apart by case.
  for (const file of files) count.set(short(file).toLowerCase(), (count.get(short(file).toLowerCase()) ?? 0) + 1);
  return files.map((file) => (count.get(short(file).toLowerCase()) > 1 ? file.replace(/\./g, '_') : short(file)));
}
