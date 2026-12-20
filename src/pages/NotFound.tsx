import { Compass } from 'lucide-react';
import { Button, EmptyState } from '../components/ui';
import { navigate } from '../app/router';

export function NotFound() {
  return (
    <div className="card">
      <EmptyState icon={Compass} title="Page not found" action={<Button variant="primary" onClick={() => navigate('/dashboard')}>Go to dashboard</Button>}>
        This page does not exist. It may have been a link to a record that was deleted.
      </EmptyState>
    </div>
  );
}
