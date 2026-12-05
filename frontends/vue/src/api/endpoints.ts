export const permissions = {
  customer: "read:customer",
  admin: "read:admin-messages",
} as const;
export type Permission = (typeof permissions)[keyof typeof permissions];

export interface Endpoint {
  title: string;
  path: `/api/${string}`;
  method: "GET";
  auth: boolean;
  permission?: Permission;
}
export const endpoints = {
  public: {
    title: "Public",
    method: "GET",
    path: "/api/messages/public",
    auth: false,
  },
  protected: {
    title: "Protected",
    method: "GET",
    path: "/api/messages/protected",
    auth: true,
  },
  customer: {
    title: "Customer",
    method: "GET",
    path: "/api/messages/protected/customer",
    auth: true,
    permission: permissions.customer,
  },
  admin: {
    title: "Administration",
    method: "GET",
    path: "/api/messages/admin",
    auth: true,
    permission: permissions.admin,
  },
} as const satisfies Record<string, Endpoint>;

export const infoEndpoint = {
  method: "GET",
  path: "/api/info",
  auth: false,
} as const;
