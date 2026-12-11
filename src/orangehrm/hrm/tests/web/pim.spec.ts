import { test } from '../../core/fixtures';

// Os testes sem @noAuth começam já autenticados: o motor faz o login uma vez e reutiliza a sessão.
test.describe('PIM', () => {
  test('abre o painel já autenticado', { tag: ['@desktop', '@ci'] }, async ({ pimPage }) => {
    await test.step('Então vejo o painel', async () => {
      await pimPage.expectModule({ name: 'Dashboard' });
    });
  });

  test('lista os empregados', { tag: ['@desktop'] }, async ({ pimPage }) => {
    await test.step('Quando abro o PIM e pesquiso sem filtros', async () => {
      await pimPage.openModule({ name: 'PIM' });
      await pimPage.searchEmployees();
    });
    await test.step('Então vejo a lista de empregados', async () => {
      await pimPage.expectEmployees();
    });
  });

  test(
    'recusa o login com credenciais inválidas',
    { tag: ['@desktop', '@noAuth'] },
    async ({ loginPage }) => {
      await test.step('Quando entro com uma palavra-passe errada', async () => {
        await loginPage.login({ user: 'Admin', password: 'palavra-passe-errada' });
      });
      await test.step('Então vejo a mensagem de credenciais inválidas', async () => {
        await loginPage.expectError({ message: 'Invalid credentials' });
      });
    },
  );
});
