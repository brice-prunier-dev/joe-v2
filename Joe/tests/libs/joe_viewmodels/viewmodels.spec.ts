import { expect, test } from '@playwright/test';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { setupTestBed } from './testbed';
import { Viewmodels } from '../../../libs/joe/viewmodels/src/lib/viewmodels/viewmodels';

setupTestBed();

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
    expect(fixture.nativeElement.textContent).toContain('Viewmodels works!');
  });
});
