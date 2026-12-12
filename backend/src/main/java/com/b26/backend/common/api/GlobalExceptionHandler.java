package com.b26.backend.common.api;

import java.util.List;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {
  private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(GlobalExceptionHandler.class);

  @ExceptionHandler(ApiException.class)
  public ResponseEntity<Object> handleApiException(ApiException exception) {
    Object body = exception instanceof BadRequestException invalid
        ? new ValidationErrorResponse("Validation failed",
            List.of(new ValidationFieldError(invalid.field(), exception.getMessage())))
        : new ApiError(exception.getMessage());
    return ResponseEntity.status(exception.status()).body(body);
  }

  @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  public ApiError handleOptimisticLock(ObjectOptimisticLockingFailureException exception) {
    return new ApiError(ConflictException.BOARD_CHANGED);
  }

  /** Safety net for races that pass the service-level uniqueness checks. */
  @ExceptionHandler(DataIntegrityViolationException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  public ApiError handleDataIntegrity(DataIntegrityViolationException exception) {
    return new ApiError("This change conflicts with existing data.");
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  public ValidationErrorResponse handleValidation(MethodArgumentNotValidException exception) {
    List<ValidationFieldError> errors =
        exception.getBindingResult().getFieldErrors().stream()
            .map(error -> new ValidationFieldError(error.getField(), error.getDefaultMessage()))
            .toList();
    return new ValidationErrorResponse("Validation failed", errors);
  }

  /** A path or query value of the wrong type, such as ?page=abc. */
  @ExceptionHandler(org.springframework.beans.TypeMismatchException.class)
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  public ValidationErrorResponse handleTypeMismatch(org.springframework.beans.TypeMismatchException exception) {
    String name = exception instanceof org.springframework.web.method.annotation.MethodArgumentTypeMismatchException mismatch
        ? mismatch.getName() : "request";
    return new ValidationErrorResponse("Validation failed", List.of(new ValidationFieldError(name, "Invalid value")));
  }

  /**
   * Everything else answers in the API's own shape. Spring's own request errors (unknown route,
   * wrong method, missing parameter, upstream failures) keep their status; anything unexpected is
   * logged and answered as a plain 500 without internal detail.
   */
  @ExceptionHandler(Exception.class)
  public ResponseEntity<ApiError> handleUnexpected(Exception exception) {
    if (exception instanceof org.springframework.web.ErrorResponse known) {
      HttpStatus status = HttpStatus.resolve(known.getStatusCode().value());
      return ResponseEntity.status(known.getStatusCode()).headers(known.getHeaders())
          .body(new ApiError(status == null ? "Request failed" : status.getReasonPhrase()));
    }
    // The client went away mid-response; there is nobody to answer.
    if (exception instanceof org.springframework.web.context.request.async.AsyncRequestNotUsableException) {
      return null;
    }
    log.error("Unhandled error", exception);
    return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
        .body(new ApiError("Something went wrong. Please try again."));
  }

  @ExceptionHandler(HttpMessageNotReadableException.class)
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  public ValidationErrorResponse handleUnreadableBody(HttpMessageNotReadableException exception) {
    return new ValidationErrorResponse(
        "Invalid request body", List.of(new ValidationFieldError("body", "Malformed JSON payload")));
  }
}
