import { expect, test } from '@dorivaldongoma/automation-engine/base-fixtures';

// Canal API com auth: 'NONE': o apiContext do motor já vem com a baseURL (CATALOGO_API_HOST) e sem
// login, por isso este projecto não precisa de fixtures próprias.
test.describe('Catálogo público', () => {
  test('lista os produtos sem autenticação', { tag: ['@ci'] }, async ({ apiContext }) => {
    const response = await test.step('Quando peço a lista de produtos', async () => {
      return await apiContext.get('/products');
    });
    await test.step('Então recebo produtos', async () => {
      expect(response.status()).toBe(200);
      const body = (await response.json()) as { data: unknown[] };
      expect(body.data.length).toBeGreaterThan(0);
    });
  });

  test('pesquisa produtos pelo nome', async ({ apiContext }) => {
    const response = await test.step('Quando pesquiso por "pliers"', async () => {
      return await apiContext.get('/products/search', { params: { q: 'pliers' } });
    });
    await test.step('Então todos os resultados têm "Pliers" no nome', async () => {
      expect(response.status()).toBe(200);
      const body = (await response.json()) as { data: { name: string }[] };
      expect(body.data.length).toBeGreaterThan(0);
      for (const product of body.data) {
        expect(product.name).toContain('Pliers');
      }
    });
  });
});
