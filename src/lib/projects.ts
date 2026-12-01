import { getCollection, type CollectionEntry } from 'astro:content';

export type Project = CollectionEntry<'projects'>;

/** All projects in catalogue order: manual `order` first, then newest. */
export async function getProjects(): Promise<Project[]> {
  const all = await getCollection('projects');
  return all.sort(
    (a, b) => a.data.order - b.data.order || b.data.year - a.data.year
  );
}

/** Catalogue number "01", "02", … derived from the full list so it never shifts. */
export function projectNumber(projects: Project[], project: Project): string {
  const index = projects.findIndex((p) => p.id === project.id);
  return String(index + 1).padStart(2, '0');
}

/** The entry after this one, wrapping to the start. Null when there is only one. */
export function nextProject(projects: Project[], project: Project): Project | null {
  if (projects.length < 2) return null;
  const index = projects.findIndex((p) => p.id === project.id);
  return projects[(index + 1) % projects.length] ?? null;
}

/** Every category in use, deduped and alphabetised — drives the index filters. */
export function allCategories(projects: Project[]): string[] {
  return [...new Set(projects.flatMap((p) => p.data.categories))].sort((a, b) =>
    a.localeCompare(b)
  );
}