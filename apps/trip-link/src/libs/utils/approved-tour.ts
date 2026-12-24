import { PipelineStage } from 'mongoose';
import { Tour } from '../dto/tour/tour';
import { TourInput } from '../dto/tour/tour.input';
import { TourStatus } from '../enums/tour.enum';

// Everything that an agent can edit. A new tour field does not compile until it is listed here.
const CONTENT_FIELDS: Record<keyof TourInput, true> = {
	tourTitle: true,
	tourDescription: true,
	tourDestination: true,
	tourCountry: true,
	tourCity: true,
	tourImages: true,
	tourPrice: true,
	tourDiscountPrice: true,
	tourDurationDays: true,
	tourAvailableDates: true,
	tourAvailableSeats: true,
	tourMaxGroupSize: true,
	tourCategory: true,
	tourDifficulty: true,
	tourLanguages: true,
	tourTransportation: true,
	tourAccommodation: true,
	tourMeals: true,
	tourItinerary: true,
	tourIncludedServices: true,
	tourExcludedServices: true,
};

export type ApprovedVersion = Record<string, unknown>;

// The content that an admin approved. Empty optional fields are stored as null, so that new values cannot show through.
export function approvedVersionOf(tour: Tour): ApprovedVersion {
	const fields = Object.keys(CONTENT_FIELDS) as Array<keyof TourInput>;
	return Object.fromEntries(fields.map((field) => [field, tour[field] ?? null]));
}

// For the lists of travelers, after the tour was joined as tourData: hides content that no admin has approved.
export const HIDE_UNAPPROVED_TOUR: PipelineStage.Set = {
	$set: {
		tourData: {
			$switch: {
				branches: [
					{
						case: { $ifNull: ['$tourData.approvedVersion', false] },
						then: {
							$mergeObjects: [
								'$tourData',
								'$tourData.approvedVersion',
								{
									// Only departures that still exist, so that a traveler can see when the booked one is gone.
									tourAvailableDates: {
										$filter: {
											input: '$tourData.approvedVersion.tourAvailableDates',
											as: 'date',
											cond: { $in: ['$$date._id', '$tourData.tourAvailableDates._id'] },
										},
									},
								},
							],
						},
					},
					// Resubmitted before approved versions were stored: the approved content is not known.
					{ case: { $in: ['$tourData.tourStatus', [TourStatus.DRAFT, TourStatus.PENDING]] }, then: null },
				],
				default: '$tourData',
			},
		},
	},
};
