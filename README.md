<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ pnpm install
```

## Compile and run the project

```bash
# development
$ pnpm run start

# watch mode
$ pnpm run start:dev

# production mode
$ pnpm run start:prod
```

## Run tests

```bash
# unit tests
$ pnpm run test

# e2e tests
$ pnpm run test:e2e

# test coverage
$ pnpm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ pnpm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Database
We use postgresql14 to install, do the following

```bash
$ brew install postgresql@14
```

you can start it up with

```bash
$ brew services start postgresql@14
```
## Migrations
We use prisma to generate migrations. Here are some of the steps to achieve this

1. Update the `schema.prisma` file with new schema of schema changes.
2. Create a migration file using command 👇🏿

      ```bash
      $ pnpm prisma migrate dev --name change_this_name
      ```

3. One migration file is created, run command to reads= your schema file and generates custom typescript code in `node_modules`. e.g if you have a model called `User` it creates function `db.user.findMany()`

      ```bash
      $ pnpm prisma generate
      ```




## Setting Up

#### Prerequisites
- You will need [docker](https://docs.docker.com/desktop/setup/install/mac-install/) installed on desktop

**[Deprecated]** To setup your backend run the following

```bash
$ make setup
$ pnpm run start:dev
$ pnpm supabase start
```

**[Supported]** Alternatively you can start backend with Docker

```bash
$ pnpm install
$ pnpm supabase start
$ make setup-prisma
$ make setup-ssl
$ pnpm prisma migrate deploy
$ pnpm start:container-dev
$ docker exec -it  envoye-nest-app  node dist/src/cli.js setup --email <yourEmail>
``` 
**Ensure you copy the supa base keys before running the docker exec command.**

while running $make setup-ssl, password requested is your system password.

very file exists with
```bash
ls -la /etc/letsencrypt/live/api.envoye.co/
```
after setup, please use seed to update db and run the following

```bash
$ pnpm prisma migrate deploy
$ docker compose up -d --build
```

### Email Service

- Locally emails can be viewed at http://127.0.0.1:54324 when Supabase is running locally.
- In production emails are sent via an SMTP server


### Setup FAQ
- Permissions denied error you can run the following

  ```bash
  $ chmod +x scripts/*.sh
  ```

- supabase runs locally [here](http://127.0.0.1:54323/project/default)
- run `pnpm supabase status` to see local keys

## Log into shell

```bash
  $ docker exec -it envoye-nest-app sh
 ```
## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).
- To learn about setting up [supabase](https://www.reddit.com/r/Supabase/comments/1m87gqb/how_to_configure_supabases_local_development/) for local development
- Prisma fields [docs](https://www.prisma.io/docs/orm/reference/prisma-schema-reference#model-fields)
- How to create schema [example](https://github.com/exwestafrican/wagz/pull/15#issue-3751650684)

## Notes
To run supabase commands we need to add prefix pnpm e.g

```bash
$ pnpm supabase login
```

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
