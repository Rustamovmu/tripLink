import { Logger, Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver } from '@nestjs/apollo';
import { ApolloServerErrorCode } from '@apollo/server/errors';
import { GraphQLFormattedError } from 'graphql';
import { AppResolver } from './app.resolver';
import { ComponentsModule } from './components/components.module';
import { DatabaseModule } from './database/database.module';
import { formatGraphQLError, hideInternalText } from './libs/utils/graphql-error';

const graphQLLogger = new Logger('GraphQL');

@Module({
	imports: [
		ConfigModule.forRoot(),
		GraphQLModule.forRoot({
			driver: ApolloDriver,
			// GraphiQL outside production only; `playground: false` keeps the deprecated Apollo 4 plugin unused.
			graphiql: process.env.NODE_ENV !== 'production',
			playground: false,
			uploads: false,
			context: ({ req, res }: { req: unknown; res: unknown }) => ({ req, res }),
			autoSchemaFile: true,
			formatError: (error: GraphQLFormattedError, originalError: unknown): GraphQLFormattedError => {
				const formattedError = formatGraphQLError(error, originalError);

				// The client left before the answer, for example to another page. A started action still finishes.
				if (formattedError.extensions?.code === ApolloServerErrorCode.REQUEST_ABORTED) return formattedError;

				graphQLLogger.error(`${String(formattedError.extensions?.code)}: ${formattedError.message}`);
				return hideInternalText(formattedError, originalError);
			},
		}),
		ComponentsModule,
		DatabaseModule,
	],
	controllers: [AppController],
	providers: [AppService, AppResolver],
})
export class AppModule {}
