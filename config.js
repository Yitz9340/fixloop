'use strict';

// The one place the receiving end is configured.
//
// Set endpoint to the URL that accepts a report, for example
//   endpoint: 'https://fixloop-reports.example.workers.dev/report'
// and the app will upload the photo and the fields there.
//
// Leave it empty and the app does not upload anything: it prepares the photo and
// the report and hands them to the phone's share sheet, exactly as it did before.
// The endpoint is unset on purpose until a receiver exists.
window.FIXLOOP_CONFIG = {
  endpoint: ''
};
