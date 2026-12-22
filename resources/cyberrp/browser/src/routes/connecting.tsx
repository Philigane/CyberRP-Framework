import { createFileRoute } from '@tanstack/react-router';

// The root owns the shared loading screen so it survives route changes.
export const Route = createFileRoute('/connecting')({ component: () => null });
