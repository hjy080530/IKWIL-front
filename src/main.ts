import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { provideCharts, withDefaultRegisterables } from 'ng2-charts';
import { MatrixController, MatrixElement } from 'chartjs-chart-matrix';
import { App } from './app/app';

bootstrapApplication(App, {
  providers: [
    provideHttpClient(),
    provideCharts(withDefaultRegisterables(MatrixController, MatrixElement)),
  ],
}).catch(console.error);
