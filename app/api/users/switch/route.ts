import { ApiError, route } from '@/lib/api';

export async function POST() {
  return route(async () => {
    throw new ApiError(403, 'Sign out and log in to access another account');
  });
}
