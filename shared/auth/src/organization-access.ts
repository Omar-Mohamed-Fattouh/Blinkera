import { createAccessControl } from 'better-auth/plugins/access';
import {
  adminAc,
  defaultStatements,
  memberAc,
  ownerAc
} from 'better-auth/plugins/organization/access';

/**
 * Better Auth organization access control.
 * Marketplace permissions stay in `@blinkera/domain/authorization`;
 * these roles only govern BA org/member/invitation APIs.
 */
const statement = {
  ...defaultStatements
} as const;

export const blinkeraOrgAc = createAccessControl(statement);

export const blinkeraOrgRoles = {
  owner: blinkeraOrgAc.newRole({
    ...ownerAc.statements
  }),
  admin: blinkeraOrgAc.newRole({
    ...adminAc.statements
  }),
  member: blinkeraOrgAc.newRole({
    ...memberAc.statements
  }),
  /** Platform support desk seat — no invite/member admin rights in Better Auth. */
  support: blinkeraOrgAc.newRole({
    ...memberAc.statements
  }),
  /** Platform finance seat — no invite/member admin rights in Better Auth. */
  finance: blinkeraOrgAc.newRole({
    ...memberAc.statements
  })
} as const;
