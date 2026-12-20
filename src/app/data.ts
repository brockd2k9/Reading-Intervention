import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { BUILT_IN_TEMPLATES, builtInSkillCategories, builtInSkills } from '../lib/defaults';
import type { AssessmentTemplate, Skill, SkillCategory, Student } from '../lib/types';
import { byName } from '../lib/insights';
import { useSettings } from './context';

// Live (auto-refreshing) data hooks. Each returns undefined while loading.

export function useStudents(includeArchived = false): Student[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.students.toArray();
    return (includeArchived ? all : all.filter((s) => s.status === 'active')).sort(byName);
  }, [includeArchived]);
}

export function useStudentMap() {
  const all = useLiveQuery(() => db.students.toArray(), []);
  return useMemo(() => new Map((all ?? []).map((s) => [s.id, s])), [all]);
}

export function useTemplates(): AssessmentTemplate[] {
  const custom = useLiveQuery(() => db.templates.toArray(), []) ?? [];
  return useMemo(() => [...BUILT_IN_TEMPLATES, ...custom.sort((a, b) => a.name.localeCompare(b.name))], [custom]);
}

export interface SkillCatalog {
  categories: SkillCategory[];
  skills: Skill[]; // visible skills
  allSkills: Skill[]; // including hidden
  skillName: (id: string) => string;
  byCategory: (categoryId: string) => Skill[];
}

export function useSkillCatalog(): SkillCatalog {
  const { settings } = useSettings();
  const customCats = useLiveQuery(() => db.skillCategories.toArray(), []) ?? [];
  const customSkills = useLiveQuery(() => db.skills.toArray(), []) ?? [];
  return useMemo(() => {
    const builtCats = builtInSkillCategories();
    const categories = [...builtCats, ...customCats.sort((a, b) => a.order - b.order)];
    const allSkills = [...builtInSkills(), ...customSkills];
    const hidden = new Set(settings.hiddenSkillIds);
    const skills = allSkills.filter((s) => !hidden.has(s.id)).sort((a, b) => a.order - b.order);
    const nameMap = new Map(allSkills.map((s) => [s.id, s.name]));
    return {
      categories,
      skills,
      allSkills,
      skillName: (id: string) => nameMap.get(id) ?? 'Removed skill',
      byCategory: (categoryId: string) => skills.filter((s) => s.categoryId === categoryId),
    };
  }, [customCats, customSkills, settings.hiddenSkillIds]);
}

export function templateById(templates: AssessmentTemplate[], id: string): AssessmentTemplate | undefined {
  return templates.find((t) => t.id === id);
}
