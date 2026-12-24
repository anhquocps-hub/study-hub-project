import { RouterProvider } from 'react-router/dom';
import { AuthProvider } from '../features/auth';
import { Toaster, TooltipProvider } from '../shared/ui';
import { router } from './routes/router';

export default function App() {
  return (
    <AuthProvider>
      <TooltipProvider delayDuration={300}>
        <RouterProvider router={router} />
        <Toaster />
      </TooltipProvider>
    </AuthProvider>
  );
}
