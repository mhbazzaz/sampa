export const RabbitMQ = {
  exchanges: {
    IDP: 'idp_exchange',
  },
  queue: {
    USER_EVENTS: 'sampa.user-events',
    ROLE_ASSIGN: 'sampa.role-assign',
    ROLE_REVOKE: 'sampa.role-revoke',
    ASSET_DELETE: 'sampa.delete-asset',
  },
  timeout: 30000,
};
