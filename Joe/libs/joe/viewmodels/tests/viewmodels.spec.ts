import { expect, test } from '@playwright/test';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Viewmodels } from '../src/lib/viewmodels/viewmodels';

test.describe('Viewmodels', () => {
  let component: Viewmodels;
  let fixture: ComponentFixture<Viewmodels>;

  test.beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Viewmodels],
    }).compileComponents();

    fixture = TestBed.createComponent(Viewmodels);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  test('should create', () => {
    expect(component).toBeTruthy();
  });
});
