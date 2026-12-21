import { useEffect } from 'react';
import { useRoute, navigate } from './router';
import { useSettings } from './context';
import { applyTheme } from './Boot';
import { Shell } from './Shell';
import { Dashboard } from '../pages/Dashboard';
import { StudentsPage } from '../pages/students/StudentsPage';
import { StudentProfile } from '../pages/students/StudentProfile';
import { AssessmentsPage } from '../pages/assessments/AssessmentsPage';
import { AssessmentEditor } from '../pages/assessments/AssessmentEditor';
import { AssessmentDetail } from '../pages/assessments/AssessmentDetail';
import { SkillTracker } from '../pages/skills/SkillTracker';
import { PlansPage } from '../pages/plans/PlansPage';
import { PlanEditor } from '../pages/plans/PlanEditor';
import { PlanDetail } from '../pages/plans/PlanDetail';
import { SessionsPage } from '../pages/sessions/SessionsPage';
import { GroupsPage } from '../pages/groups/GroupsPage';
import { GroupDetail } from '../pages/groups/GroupDetail';
import { ProgressPage } from '../pages/progress/ProgressPage';
import { ReportsPage } from '../pages/reports/ReportsPage';
import { ResourcesPage } from '../pages/resources/ResourcesPage';
import { SettingsPage } from '../pages/settings/SettingsPage';
import { HelpPage } from '../pages/help/HelpPage';
import { Onboarding } from '../pages/onboarding/Onboarding';
import { NotFound } from '../pages/NotFound';
import { ImporterPage } from '../pages/importer/ImporterPage';
import { TemplateReviewPage, TemplateEditPage } from '../pages/importer/TemplateEditor';
import { GradingReviewPage } from '../pages/importer/GradingReview';

export function App() {
  const route = useRoute();
  const { settings } = useSettings();

  useEffect(() => {
    applyTheme(settings.theme);
    if (settings.theme !== 'system') return;
    const m = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => applyTheme('system');
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [settings.theme]);

  useEffect(() => {
    if (!route.path.length) navigate('/dashboard', { replace: true });
  }, [route.path.length]);

  useEffect(() => {
    document.getElementById('main')?.scrollTo({ top: 0 });
  }, [route.path.join('/')]);

  if (!settings.onboardingComplete) return <Onboarding />;

  const [section, id, sub] = route.path;
  let active: string = section ?? 'dashboard';
  let page: React.ReactNode;

  switch (section) {
    case undefined:
    case 'dashboard':
      page = <Dashboard />;
      break;
    case 'students':
      page = id ? <StudentProfile id={id} tab={route.query.get('tab') ?? undefined} /> : <StudentsPage query={route.query} />;
      break;
    case 'progress':
      active = 'students';
      page = <ProgressPage query={route.query} />;
      break;
    case 'assessments':
      if (id === 'new') page = <AssessmentEditor key={`new?${route.query.toString()}`} query={route.query} />;
      else if (id && sub === 'edit') page = <AssessmentEditor id={id} query={route.query} />;
      else if (id) page = <AssessmentDetail id={id} />;
      else page = <AssessmentsPage query={route.query} />;
      break;
    case 'importer':
      if (id === 'review-template') page = <TemplateReviewPage />;
      else if (id === 'grade') page = <GradingReviewPage />;
      else if (id === 'templates' && sub) page = <TemplateEditPage key={sub} id={sub} />;
      else page = <ImporterPage query={route.query} />;
      break;
    case 'skills':
      page = <SkillTracker query={route.query} />;
      break;
    case 'plans':
      if (id === 'new') page = <PlanEditor key={`new?${route.query.toString()}`} query={route.query} />;
      else if (id && sub === 'edit') page = <PlanEditor id={id} query={route.query} />;
      else if (id) page = <PlanDetail id={id} />;
      else page = <PlansPage query={route.query} />;
      break;
    case 'sessions':
      page = <SessionsPage query={route.query} />;
      break;
    case 'groups':
      page = id ? <GroupDetail id={id} /> : <GroupsPage query={route.query} />;
      break;
    case 'reports':
      page = <ReportsPage query={route.query} />;
      break;
    case 'resources':
      page = <ResourcesPage query={route.query} />;
      break;
    case 'settings':
      page = <SettingsPage tab={route.query.get('tab') ?? undefined} />;
      break;
    case 'help':
      page = <HelpPage />;
      break;
    default:
      page = <NotFound />;
  }

  return (
    <Shell active={active} key="shell">
      {page}
    </Shell>
  );
}
