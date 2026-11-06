import { expect, test } from '@dorivaldongoma/automation-engine/base-fixtures';

// Exemplo contra a aplicação de demonstração do Playwright (https://demo.playwright.dev/todomvc): troque pelo sistema a testar.
// @ci: entra sempre na validação dos pedidos de integração; @desktop: viewport do canal Web.
test.describe('Lista de tarefas', () => {
  test('acrescenta uma tarefa', { tag: ['@desktop', '@ci'] }, async ({ page }) => {
    const newTodo = page.getByPlaceholder('What needs to be done?');

    await newTodo.fill('Validar o pipeline de CI');
    await newTodo.press('Enter');

    await expect(page.getByTestId('todo-title')).toHaveText(['Validar o pipeline de CI']);
    await expect(page.getByTestId('todo-count')).toContainText('1');
  });
});
