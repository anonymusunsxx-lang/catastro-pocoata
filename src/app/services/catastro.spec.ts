import { TestBed } from '@angular/core/testing';
import { Catastro } from './catastro';

describe('Catastro', () => {
  let service: Catastro;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(Catastro);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
