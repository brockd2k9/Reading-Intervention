import { Bus, CloudSun, Earth, FlaskConical, HeartHandshake, Landmark, PawPrint, Rocket, School, Sun, Trees, Trophy, Users, Wheat, type LucideIcon } from 'lucide-react';
import type { Passage, Topic } from '../../lib/fluency/types';

/**
 * Decorative cover art for a passage card, drawn in the page from the passage's topic (no image files).
 * Each topic has its own colours, scene and symbol; small variations come from the passage id so
 * neighbouring cards differ. Purely decorative: hidden from screen readers.
 */
interface Theme {
  sky: [string, string];
  ground: [string, string];
  accent: string;
  icon: LucideIcon;
  night?: boolean;
}

const THEMES: Record<Topic, Theme> = {
  animals: { sky: ['#FDE9C8', '#F7C99A'], ground: ['#8DBF7A', '#5E9A5A'], accent: '#F59E0B', icon: PawPrint },
  science: { sky: ['#D9F2F2', '#9FD8DC'], ground: ['#5FA8B0', '#3B7F8F'], accent: '#22D3EE', icon: FlaskConical },
  nature: { sky: ['#E3F4DC', '#B9E0A8'], ground: ['#6FAF6A', '#3F7F48'], accent: '#FACC15', icon: Trees },
  history: { sky: ['#F4E7D3', '#E2C9A3'], ground: ['#B9946A', '#8C6A45'], accent: '#D97706', icon: Landmark },
  sports: { sky: ['#FFE4CF', '#FDBA8C'], ground: ['#7CC278', '#4E9A57'], accent: '#F97316', icon: Trophy },
  space: { sky: ['#1E1B4B', '#3730A3'], ground: ['#4338CA', '#312E81'], accent: '#FDE68A', icon: Rocket, night: true },
  community: { sky: ['#FCE7EF', '#F5B8CC'], ground: ['#C987A8', '#9C5C80'], accent: '#F472B6', icon: Users },
  weather: { sky: ['#DCEBFB', '#A9CDF3'], ground: ['#7FA8D6', '#5683B8'], accent: '#FBBF24', icon: CloudSun },
  school: { sky: ['#E7E6FD', '#C2BEF8'], ground: ['#8F88E8', '#6259D4'], accent: '#F59E0B', icon: School },
  family: { sky: ['#FDE8E4', '#F8C2B7'], ground: ['#E39A8B', '#C26F62'], accent: '#FB7185', icon: HeartHandshake },
  transportation: { sky: ['#FEF3C7', '#FCD98A'], ground: ['#9CA3AF', '#6B7280'], accent: '#EAB308', icon: Bus },
  agriculture: { sky: ['#F3F2D2', '#E3DE9E'], ground: ['#B5A04F', '#8A7A32'], accent: '#CA8A04', icon: Wheat },
  environment: { sky: ['#DDF5EC', '#A8E2CC'], ground: ['#4FAE8A', '#2F8466'], accent: '#34D399', icon: Earth },
  everyday: { sky: ['#EFE9FB', '#D5C8F4'], ground: ['#A894DD', '#7E68C2'], accent: '#FBBF24', icon: Sun },
};

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function PassageCover({ p, className }: { p: Pick<Passage, 'id' | 'topic'>; className?: string }) {
  const t = THEMES[p.topic] ?? THEMES.everyday;
  const h = hash(p.id);
  const r = (n: number, span: number) => ((h >>> (n * 3)) % 1000) / 1000 * span;
  const Icon = t.icon;
  const g = `cov-${p.id.replace(/[^a-z0-9]/gi, '')}`;
  const sunX = 40 + r(1, 90);
  const hill1 = 70 + r(2, 18);
  const hill2 = 80 + r(3, 14);
  return (
    <div className={className} aria-hidden>
      <svg viewBox="0 0 300 160" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id={`${g}-sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={t.sky[0]} />
            <stop offset="1" stopColor={t.sky[1]} />
          </linearGradient>
          <linearGradient id={`${g}-g1`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={t.ground[0]} />
            <stop offset="1" stopColor={t.ground[1]} />
          </linearGradient>
        </defs>
        <rect width="300" height="160" fill={`url(#${g}-sky)`} />
        {t.night &&
          Array.from({ length: 18 }, (_, i) => (
            <circle key={i} cx={(hash(p.id + i) % 300) | 0} cy={(hash(i + p.id) % 90) | 0} r={i % 4 === 0 ? 1.4 : 0.8} fill="#fff" opacity={0.75} />
          ))}
        <circle cx={sunX} cy={34 + r(4, 10)} r={t.night ? 13 : 18} fill={t.accent} opacity={t.night ? 0.9 : 0.75} />
        {!t.night && <circle cx={sunX} cy={34 + r(4, 10)} r={30} fill={t.accent} opacity={0.15} />}
        <ellipse cx={210 + r(5, 50)} cy={40} rx={34} ry={9} fill="#fff" opacity={t.night ? 0.08 : 0.55} />
        <ellipse cx={150 + r(6, 40)} cy={58} rx={22} ry={6} fill="#fff" opacity={t.night ? 0.06 : 0.45} />
        <path d={`M0 ${hill1 + 40} Q 80 ${hill1} 160 ${hill1 + 30} T 300 ${hill1 + 18} V160 H0 Z`} fill={t.ground[0]} opacity={0.7} />
        <path d={`M0 ${hill2 + 50} Q 110 ${hill2 + 15} 200 ${hill2 + 45} T 300 ${hill2 + 38} V160 H0 Z`} fill={`url(#${g}-g1)`} />
      </svg>
      <Icon className="absolute right-[9%] bottom-[26%] h-[44%] w-auto text-white opacity-90 drop-shadow-[0_4px_10px_rgba(20,20,60,0.25)]" strokeWidth={1.6} />
    </div>
  );
}
