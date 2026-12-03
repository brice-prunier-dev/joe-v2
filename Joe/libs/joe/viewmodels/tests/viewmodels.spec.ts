import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Viewmodels } from '../src/lib/viewmodels/viewmodels';

describe('Viewmodels', () => {
  let component: Viewmodels;
  let fixture: ComponentFixture<Viewmodels>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Viewmodels],
    }).compileComponents();

    fixture = TestBed.createComponent(Viewmodels);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
