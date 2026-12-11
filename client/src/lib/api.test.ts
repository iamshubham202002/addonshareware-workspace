import { describe, expect, it } from 'vitest';
import { ApiError } from './api';

describe('ApiError', () => {
  it('stores status and fieldErrors accurately', () => {
    const err = new ApiError('Validation failed', 400, { email: 'Invalid email' });
    expect(err.message).toBe('Validation failed');
    expect(err.status).toBe(400);
    expect(err.fieldErrors?.email).toBe('Invalid email');
  });
});
