# Deploy — cardapiogoat.vemviverlumiar.com

## Estrutura de arquivos no servidor

```
/var/www/cardapio-goat/
├── server.js
├── package.json
├── ecosystem.config.js
├── db.json               ← criado automaticamente na 1ª execução
├── public/
│   ├── index.html        ← cardapio.html renomeado
│   └── uploads/          ← imagens dos produtos (criado automaticamente)
```

## 1. Subir arquivos para o servidor

```bash
# Na sua máquina local:
scp -r ./* usuario@SEU_IP:/var/www/cardapio-goat/

# No servidor, mova o cardapio.html para public/index.html
ssh usuario@SEU_IP
mkdir -p /var/www/cardapio-goat/public
mv /var/www/cardapio-goat/cardapio.html /var/www/cardapio-goat/public/index.html
```

## 2. Instalar dependências

```bash
cd /var/www/cardapio-goat
npm install --production
```

## 3. Iniciar com PM2

```bash
# Instalar PM2 globalmente (uma vez)
npm install -g pm2

# Iniciar a aplicação
pm2 start ecosystem.config.js

# Salvar para reiniciar automaticamente no boot
pm2 save
pm2 startup
```

## 4. Configurar Nginx

```bash
sudo cp nginx.conf /etc/nginx/sites-available/cardapiogoat
sudo ln -s /etc/nginx/sites-available/cardapiogoat /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

## 5. SSL com Certbot

```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d cardapiogoat.vemviverlumiar.com
```

## 6. Importar cardápio inicial

Abra `importar-cardapio.html` no browser (pode ser localmente):
- Ajuste a URL da API para `https://cardapiogoat.vemviverlumiar.com`
- Clique em **Importar Cardápio**
- Todos os produtos e categorias serão criados via API

## 7. Acessar painel admin

```
https://cardapiogoat.vemviverlumiar.com
→ Clique em "⚙️ Admin" no rodapé
```

## Variáveis de ambiente

Crie um arquivo `.env` baseado no `.env.example`:
```bash
cp .env.example .env
```

## Comandos úteis PM2

```bash
pm2 status            # Ver status
pm2 logs cardapio-goat # Ver logs
pm2 restart cardapio-goat
pm2 stop cardapio-goat
```

## Backup do banco de dados

```bash
# Copiar db.json + uploads para backup
tar czf backup-$(date +%Y%m%d).tar.gz db.json public/uploads/
```
