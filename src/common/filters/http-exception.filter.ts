import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    // Get the status code from the exception
    const status = exception.getStatus();

    // Get the original response body from the exception
    const exceptionResponse = exception.getResponse();

    // Extract message and data for logging and response
    let message = 'Internal Server Error';
    let errorData = {};

    if (typeof exceptionResponse === 'string') {
      message = exceptionResponse;
    } else if (typeof exceptionResponse === 'object') {
      message = (exceptionResponse as any).message || 'Unknown error';
      errorData = exceptionResponse;
    }

    // Log the error with contextual information
    this.logger.error(
      `${request.method} ${request.url} failed with status ${status}: ${message}`,
      status === HttpStatus.INTERNAL_SERVER_ERROR ? exception.stack : undefined,
    );

    // Log additional request information for debugging
    this.logger.debug(`Request headers: ${JSON.stringify(request.headers)}`);
    this.logger.debug(`Request body: ${JSON.stringify(request.body)}`);

    // Send a standardized error response
    //method, path, timestamp should be removed in production
    response.status(status).json({
      success: false,
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      method: request.method,
      message,
      ...(Object.keys(errorData).length > 0 && { error: errorData }),
    });
  }
}
