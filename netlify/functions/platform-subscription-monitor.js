const monitor = require('../../platform-subscription-monitor');

exports.handler = monitor.handler;
exports.config = {schedule: '0 * * * *'};
