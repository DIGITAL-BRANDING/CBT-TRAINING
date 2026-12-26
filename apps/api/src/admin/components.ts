import { join } from 'path';

// The React files live outside src/ because AdminJS compiles them itself.
const ui = (name: string) => join(__dirname, '../../admin-ui', name);

export function registerComponents(loader: any) {
  return {
    Dashboard: loader.add('Dashboard', ui('dashboard')) as string,
    Pricing: loader.add('PricingPage', ui('pricing')) as string,
    Reports: loader.add('ReportsPage', ui('reports')) as string,
    Aloc: loader.add('AlocImportPage', ui('aloc')) as string,
    QuestionImport: loader.add('QuestionImportPage', ui('question-import')) as string,
    Updates: loader.add('SystemUpdatesPage', ui('system-updates')) as string,
    Naira: loader.add('Naira', ui('naira')) as string,
  };
}
