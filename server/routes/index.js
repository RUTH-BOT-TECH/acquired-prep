'use strict';

const express = require('express');

const router = express.Router();

const auth = require('./auth');
router.use(auth.router);
router.use(require('./googleAuth').router);
router.use(require('./mock'));
router.use(require('./questions'));
router.use(require('./answers'));
router.use(require('./daily'));
router.use(require('./users'));
router.use(require('./leaderboard'));
router.use(require('./payments'));
router.use(require('./community'));
router.use(require('./rooms'));
router.use(require('./livestream'));
router.use(require('./cron'));
router.use(require('./pins').router);
router.use(require('./agents'));
router.use(require('./support'));
router.use(require('./whatsapp'));
router.use(require('./admin').router);

module.exports = router;
