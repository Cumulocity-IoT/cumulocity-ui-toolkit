import { baseConfig } from './base.config';
import queryGridWidget from '../../packages/query-grid-widget/cumulocity.config';

export default baseConfig(JSON.stringify(queryGridWidget.runTime.remotes), [
  'cypress/e2e/query-grid-widget.cy.ts',
]);
