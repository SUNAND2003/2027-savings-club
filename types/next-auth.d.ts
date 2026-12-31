import type { DefaultSession } from 'next-auth';
import type { PersonRole } from '@/types';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      role: PersonRole;
    } & DefaultSession['user'];
  }

  interface User {
    role?: PersonRole;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id?: string;
    role?: PersonRole;
  }
}
