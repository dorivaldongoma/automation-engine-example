import { buyer, catalogue } from '../../core/data-set';
import { test } from '../../core/fixtures';

test.describe('Compra', () => {
  test.beforeEach(async ({ credentials, loginPage }) => {
    await test.step('Dado que entrei com o utilizador standard', async () => {
      await loginPage.login(credentials({ profile: 'STANDARD' }));
    });
  });

  test(
    'ordena os produtos pelo preço, do mais barato ao mais caro',
    { tag: ['@desktop'] },
    async ({ inventoryPage }) => {
      await test.step('Quando ordeno pelo preço, do mais baixo ao mais alto', async () => {
        await inventoryPage.sortBy({ option: 'lohi' });
      });
      await test.step('Então os preços aparecem por ordem crescente', async () => {
        await inventoryPage.expectPricesAscending();
      });
    },
  );

  test(
    'finaliza a compra de um produto',
    { tag: ['@desktop', '@ci'] },
    async ({ inventoryPage, checkoutPage }) => {
      await test.step('Quando acrescento a mochila ao carrinho', async () => {
        await inventoryPage.addToCart({ product: catalogue.backpack });
        await inventoryPage.expectCartCount({ count: 1 });
      });
      await test.step('E abro o carrinho', async () => {
        await inventoryPage.openCart();
        await checkoutPage.expectCartItems({ products: [catalogue.backpack] });
      });
      await test.step('E preencho os meus dados e confirmo a encomenda', async () => {
        await checkoutPage.fillBuyer(buyer);
        await checkoutPage.finishOrder();
      });
      await test.step('Então vejo a confirmação da encomenda', async () => {
        await checkoutPage.expectOrderConfirmed();
      });
    },
  );
});
