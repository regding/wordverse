FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html styles.css hub.js /usr/share/nginx/html/
COPY games/ /usr/share/nginx/html/games/
COPY shared/ /usr/share/nginx/html/shared/

EXPOSE 80
