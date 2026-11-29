const { getLiveSystemAlerts } = require('../../utils/bpasCoreLibrary');
const { logError } = require('../../config/utill/logErr');

/**
 * System Alerts & Notification Badges Controller
 * Ported from AURA_v1 MY_Controller.php alert calculations
 */
exports.getAlerts = async (req, res) => {
  try {
    const alerts = await getLiveSystemAlerts();
    res.json({
      status: true,
      data: alerts
    });
  } catch (err) {
    logError('systemAlerts.controller.getAlerts', err, res);
  }
};
