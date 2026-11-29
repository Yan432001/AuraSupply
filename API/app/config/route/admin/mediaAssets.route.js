const {
  getMediaConfig,
  updateMediaConfig,
  createSubfolder,
  deleteSubfolder,
  listFiles,
  uploadAsset,
  cropAsset,
  deleteAssetFile
} = require('../../../controller/admin/mediaAssets.controller');

module.exports = (app) => {
  app.get('/api/admin/media-assets/config', getMediaConfig);
  app.put('/api/admin/media-assets/config', updateMediaConfig);

  app.post('/api/admin/media-assets/folders', createSubfolder);
  app.delete('/api/admin/media-assets/folders', deleteSubfolder);

  app.get('/api/admin/media-assets/files', listFiles);
  app.post('/api/admin/media-assets/upload', uploadAsset);
  app.post('/api/admin/media-assets/crop', cropAsset);
  app.delete('/api/admin/media-assets/files', deleteAssetFile);
};
