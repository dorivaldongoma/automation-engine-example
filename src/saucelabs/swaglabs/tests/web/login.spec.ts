import { catalogue, refusedLogins } from '../../core/data-set';
import { test } from '../../core/fixtures';

// @desktop e @phone: viewports do canal Web em que o teste corre (--viewport=desktop|phone).
// @ci: entra na validação dos pedidos de integração quando a análise de impacto não escolhe testes.
test.describe('Login', () => {
  test(
    'entra com o utilizador standard e vê o catálogo',
    { tag: ['@desktop', '@phone', '@ci'] },
    async ({ credentials, loginPage, inventoryPage }) => {
      await test.step('Quando entro com o utilizador standard', async () => {
        await loginPage.login(credentials({ profile: 'STANDARD' }));
      });
      await test.step('Então vejo o catálogo com todos os produtos', async () => {
        await inventoryPage.expectCatalogue({ products: catalogue.products });
      });
    },
  );

  for (const row of refusedLogins) {
    test(
      `recusa o login: ${row.cenario}`,
      {
        tag: ['@desktop'],
        annotation: [{ type: 'testDataset', description: `cenario=${row.cenario}` }],
      },
      async ({ credentials, loginPage }) => {
        await test.step(`Quando entro com ${row.cenario}`, async () => {
          await loginPage.login(credentials(row));
        });
        await test.step('Então vejo a mensagem de erro e continuo no login', async () => {
          await loginPage.expectError({ message: row.message });
        });
      },
    );
  }
});
