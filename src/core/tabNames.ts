/**
 * Folder names that tell apart open files with the same name ("GUIDE.png" in Docs and in
 * Work), '' where the name is enough. Files are compared without case, as people read them.
 */
export function folderHints(files: { name: string; path: string | null }[]): string[] {
  const key = (f: { name: string }): string => f.name.toLowerCase()
  const folders = files.map((f) => (f.path ?? '').split(/[\\/]/).filter(Boolean).slice(0, -1))
  return files.map((f, i) => {
    const same = files.flatMap((o, k) => (k !== i && key(o) === key(f) ? [folders[k]] : []))
    const mine = folders[i]
    if (!same.length || !mine.length) return ''
    // The nearest folder whose name no other file of this name shares at that depth.
    for (let up = 1; up <= mine.length; up++) {
      const name = mine[mine.length - up]
      if (same.every((o) => o[o.length - up]?.toLowerCase() !== name.toLowerCase())) return name
    }
    return mine[mine.length - 1]
  })
}
