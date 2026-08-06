const {
  handleStart,
  handleCancel,
  handleHelp,
  handleOrder,
  handleDefaultMessage,
  handleMyRef,
  handleMyRefMenu,
  handleMyCommissions,
  buildCommissionListMessage,
} = require('./command.handler');
const {
  orderComposer,
  startOrderFlow,
  showLanguageSelection,
} = require('./order');
const {
  adminComposer,
  handleAdminStats,
  handleFindOrder,
  handleAdminDashboard,
  handleAdminPending,
  handleAdminMenu,
  handleAdminUserCommand,
} = require('./admin.handler');

module.exports = {
  handleStart,
  handleCancel,
  handleHelp,
  handleOrder,
  handleDefaultMessage,
  handleMyRef,
  handleMyRefMenu,
  handleMyCommissions,
  buildCommissionListMessage,
  orderComposer,
  startOrderFlow,
  showLanguageSelection,
  adminComposer,
  handleAdminStats,
  handleFindOrder,
  handleAdminDashboard,
  handleAdminPending,
  handleAdminMenu,
  handleAdminUserCommand,
};
