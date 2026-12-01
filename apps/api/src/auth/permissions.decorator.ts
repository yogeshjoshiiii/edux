import { SetMetadata } from '@nestjs/common';

export const REQUIRED_PERMISSIONS = 'edux:required-permissions';
export const REQUIRED_PLAN_FEATURE = 'edux:required-plan-feature';

export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);

export const RequirePlanFeature = (feature: string) =>
  SetMetadata(REQUIRED_PLAN_FEATURE, feature);
