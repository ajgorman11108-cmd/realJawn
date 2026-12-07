'use strict';
// Cloud-only launcher: require password protection and bind to the hosting platform port.
process.env.MM_CLOUD='1';
if (!process.env.MM_SCALP_MODE) process.env.MM_SCALP_MODE='classic';
require('./server.js');
