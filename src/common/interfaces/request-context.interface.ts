export interface AuthenticatedUser {
  userId: string;
  email: string;
  isPlatformAdmin: boolean;
  tenantId?: string;
  membershipId?: string;
  roleName?: string;
  permissions: string[];
  regionId?: string | null;
  locationId?: string | null;
}

export interface RequestWithContext extends Request {
  user: AuthenticatedUser;
  requestId: string;
}
