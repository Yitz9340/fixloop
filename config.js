'use strict';

// The one place the receiving end is configured.
//
// endpoint: where a report is posted. Leave it empty and the app does not upload
// anything: it prepares the photo and the report and hands them to the phone's
// share sheet instead.
// key: the shared header the Worker checks. It is in this file, so it is public:
// it keeps casual scanners out, not a determined person. See the readme.
window.FIXLOOP_CONFIG = {
  endpoint: 'https://fixloop.9340yitz.workers.dev/report',
  key: 'fk_9744b247b4392aa95b226e06e74fb993'
};
