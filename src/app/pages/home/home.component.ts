import { Component, inject } from '@angular/core';
import { AuthComponent } from '../../components/auth/auth.component';
import { FeatureDetailsComponent } from '../../components/feature-details/feature-details.component';
import { MapComponent } from '../../components/map/map.component';
import { SearchFormComponent } from '../../components/search-form/search-form.component';
import { SidebarComponent } from '../../components/sidebar/sidebar.component';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-home',
  imports: [
    AuthComponent,
    FeatureDetailsComponent,
    MapComponent,
    SearchFormComponent,
    SidebarComponent,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent {
  protected readonly authService = inject(AuthService);
}
