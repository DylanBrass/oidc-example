export const navigation = [
  ["/", "Home"],
  ["/public", "Public"],
  ["/protected", "Protected", true],
  ["/customer", "Customer", "read:customer"],
  ["/admin", "Administration", "read:admin-messages"],
  ["/profile", "Profile", true],
  ["/playground", "API Playground"],
] as const;
