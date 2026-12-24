import { registerEnumType } from '@nestjs/graphql';

export enum Message {
	SOMETHING_WENT_WRONG = 'Something went wrong!',
	NO_DATA_FOUND = 'No data found!',
	CREATE_FAILED = 'Create failed!',
	UPDATE_FAILED = 'Update failed!',
	REMOVE_FAILED = 'Remove failed!',
	UPLOAD_FAILED = 'Upload failed!',
	UPLOAD_TOO_LARGE = 'Each image must be 15,000,000 bytes or smaller!',
	BAD_REQUEST = 'Bad Request',

	NO_MEMBER_NICK = 'No member with that member nick!',
	BLOCKED_USER = 'You have been blocked!',
	WRONG_PASSWORD = 'Wrong password, try again!',
	INVALID_CREDENTIALS = 'Invalid nickname or password!',
	ACCOUNT_UNAVAILABLE = 'This account is not available!',
	NOT_AUTHENTICATED = 'You are not authenticated, please login first!',
	TOKEN_NOT_EXIST = 'Bearer Token is not provided!',
	ONLY_SPECIFIC_ROLES_ALLOWED = 'Allowed only for members with specific roles!',
	NOT_ALLOWED_REQUEST = 'Not Allowed Request!',
	BOOKING_ACTION_UNAVAILABLE = 'This action is not available for the booking in its current state!',
	BOOKING_SEATS_UNAVAILABLE = 'This departure does not have enough seats left or can no longer be booked.',
	BOOKING_DEPARTURE_GONE = 'The booked departure was moved or removed, so this booking can only be rejected.',
	DEPARTURE_GONE = 'This departure was moved or removed. Check the current dates.',
	PROVIDE_ALLOWED_FORMAT = 'Please provide jpg, jpeg or png images!',
	SELF_SUBSCRIPTION_DENIED = 'Self subscription is denied!',
	USED_MEMBER_NICK_OR_PHONE = 'Already used member nick or phone!',
	USED_MEMBER_NICK_EMAIL_OR_PHONE = 'Nickname, email, or phone is already in use!',
	INVALID_AUTH_CONTACT = 'Provide the contact required by the selected authentication type!',
	UNSUPPORTED_AUTH_TYPE = 'This authentication type is not supported yet!',
	NO_UPDATE_FIELDS = 'Provide at least one field to update!',
	MEMBER_CHANGED = 'The role or status of this member has changed. Check the current values and save again.',
	TOUR_CHANGED = 'This tour has changed. Check the current version and try again.',
	TOUR_CANCELLED = 'The tour was cancelled.',
	TOUR_PUBLISHED = 'Published tours cannot be edited. Only their status can be changed.',
	INCORRECT_CURRENT_PASSWORD = 'Current password is incorrect!',
	NEW_PASSWORD_MUST_DIFFER = 'New password must differ from the current password!',
}

export enum Direction {
	ASC = 1,
	DESC = -1,
}

registerEnumType(Direction, {
	name: 'Direction',
});
