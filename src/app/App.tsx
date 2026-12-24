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
import { LibraryPage } from '../pages/fluency/LibraryPage';
import { PassageDetail } from '../pages/fluency/PassageDetail';
import { PassagePrint } from '../pages/fluency/PassagePrint';
import { ReadingSession } from '../pages/fluency/ReadingSession';
import { ResultPage } from '../pages/fluency/ResultPage';
import { PracticePage } from '../pages/fluency/PracticePage';
import { MyPassagesPage, PassageEditor } from '../pages/fluency/MyPassages';
import { FluencyProgressPage } from '../pages/fluency/FluencyProgress';
import { FluencyReportsPage } from '../pages/fluency/FluencyReports';
import { NewAssessmentPage } from '../pages/phonics/NewAssessment';
import { SessionPage as PhonicsSession } from '../pages/phonics/Session';
import { PresentWindow } from '../pages/phonics/Present';
import { ResultPage as PhonicsResultPage, ResultsIndexPage } from '../pages/phonics/Results';
import { PhonicsHistoryPage, PhonicsProgressPage } from '../pages/phonics/Progress';
import { PhonicsReportsPage } from '../pages/phonics/Reports';
import { CustomAssessmentsPage, ItemLibraryPage, ItemSetEditor } from '../pages/phonics/Library';
import { PhonicsPrintPage } from '../pages/phonics/PrintForms';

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

  const [section, id, sub] = route.path;
  // The Quick Phonics student window is shown on its own, without the sidebar or anything else.
  if (section === 'phonics' && id === 'present' && sub) return <PresentWindow id={sub} />;
  if (!settings.onboardingComplete) return <Onboarding />;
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
    case 'fluency': {
      const q = route.query.toString();
      if (id === 'passages' && sub && route.path[3] === 'print') page = <PassagePrint key={sub} id={sub} query={route.query} />;
      else if (id === 'passages' && sub) page = <PassageDetail key={sub} id={sub} />;
      else if (id === 'assess') page = <ReadingSession key={`assess?${q}`} mode="assessment" query={route.query} />;
      else if (id === 'practice' && sub === 'read') page = <ReadingSession key={`practice?${q}`} mode="practice" query={route.query} />;
      else if (id === 'practice') page = <PracticePage query={route.query} />;
      else if (id === 'results' && sub) page = <ResultPage key={sub} id={sub} />;
      else if (id === 'my-passages' && sub === 'new') page = <PassageEditor key="new" />;
      else if (id === 'my-passages' && sub && route.path[3] === 'edit') page = <PassageEditor key={sub} id={sub} />;
      else if (id === 'my-passages') page = <MyPassagesPage />;
      else if (id === 'progress') page = <FluencyProgressPage query={route.query} />;
      else if (id === 'reports') page = <FluencyReportsPage key={q} query={route.query} />;
      else if (!id) page = <LibraryPage />;
      else page = <NotFound />;
      break;
    }
    case 'phonics': {
      const q = route.query.toString();
      if (id === 'session' && sub) page = <PhonicsSession key={sub} id={sub} />;
      else if (id === 'results' && sub) page = <PhonicsResultPage key={sub} id={sub} query={route.query} />;
      else if (id === 'results') page = <ResultsIndexPage key={q} query={route.query} />;
      else if (id === 'history') page = <PhonicsHistoryPage key={q} query={route.query} />;
      else if (id === 'progress') page = <PhonicsProgressPage key={q} query={route.query} />;
      else if (id === 'reports') page = <PhonicsReportsPage key={q} query={route.query} />;
      else if (id === 'items' && sub && route.path[3] === 'edit') page = <ItemSetEditor key={sub} id={sub} />;
      else if (id === 'items') page = <ItemLibraryPage key={q} query={route.query} />;
      else if (id === 'custom') page = <CustomAssessmentsPage />;
      else if (id === 'print') page = <PhonicsPrintPage key={q} query={route.query} />;
      else if (!id) page = <NewAssessmentPage key={q} query={route.query} />;
      else page = <NotFound />;
      break;
    }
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
