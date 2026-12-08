import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { EmptyState } from '../components/ui.jsx';

export default function NotFound() {
  return (
    <div className="pt-12">
      <EmptyState
        icon={Compass}
        title="Page not found"
        text="There is no screen at this address"
        action={
          <Link to="/" className="btn btn-primary">
            Go to Home
          </Link>
        }
      />
    </div>
  );
}
