import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import { Hotel, MapPin, Bed, Wifi, Utensils, Dumbbell, CarFront, Wind, Coffee, Star, Clock, Calendar, X } from "lucide-react";
import { HotelOption } from "@/types/destination";

const amenityIcons: Record<string, any> = {
  'Free WiFi': Wifi,
  'WiFi': Wifi,
  'Restaurant': Utensils,
  'Fitness Center': Dumbbell,
  'Gym': Dumbbell,
  'Parking': CarFront,
  'Room Service': Coffee,
  'Air Conditioning': Wind,
  'Mini Bar': Coffee,
};

interface RealHotelCardProps {
  hotel: HotelOption;
  onSelect?: (hotel: HotelOption) => void;
  isSelected?: boolean;
}

const RealHotelCard = ({ hotel, onSelect, isSelected }: RealHotelCardProps) => {
  const [showDetails, setShowDetails] = useState(false);
  const defaultImage = "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&h=800&fit=crop&q=95";
  const images = hotel.imageUrls && hotel.imageUrls.length > 0 ? hotel.imageUrls : [hotel.imageUrl || defaultImage];
  
  console.log('Hotel:', hotel.name, 'Images count:', images.length, 'ImageUrls:', hotel.imageUrls);

  return (
    <>
      <Card className={`overflow-hidden hover:shadow-md transition-all ${isSelected ? 'ring-2 ring-primary' : ''}`}>
        <div className="flex flex-col">
          <div className="relative w-full h-48 overflow-hidden">
            {images.length > 1 ? (
              <Carousel className="w-full h-48" opts={{ loop: true }}>
                <CarouselContent className="h-48">
                  {images.map((image, index) => (
                    <CarouselItem key={index} className="h-48">
                      <img
                        src={image}
                        alt={`${hotel.name} - Image ${index + 1}`}
                        className="w-full h-48 object-cover"
                        onError={(e) => {
                          e.currentTarget.src = defaultImage;
                        }}
                      />
                    </CarouselItem>
                  ))}
                </CarouselContent>
                <CarouselPrevious className="left-2 bg-background/90 hover:bg-background border-0" />
                <CarouselNext className="right-2 bg-background/90 hover:bg-background border-0" />
              </Carousel>
            ) : (
              <img
                src={images[0]}
                alt={hotel.name}
                className="w-full h-48 object-cover"
                onError={(e) => {
                  e.currentTarget.src = defaultImage;
                }}
              />
            )}
            {hotel.stars && (
              <div className="absolute top-2 right-2 bg-background/90 backdrop-blur-sm px-2 py-1 rounded-md flex items-center gap-1 z-10">
                {[...Array(hotel.stars)].map((_, i) => (
                  <Star key={i} className="h-3 w-3 fill-primary text-primary" />
                ))}
              </div>
            )}
          </div>
          
          <div className="p-4 space-y-3">
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1">
                  <h4 className="font-semibold text-base leading-tight">{hotel.name}</h4>
                  {hotel.location && (
                    <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3" />
                      <span>{hotel.location}</span>
                    </div>
                  )}
                </div>
                <div className="text-right">
                  <div className="text-xl font-bold text-secondary">
                    £{parseFloat(hotel.pricePerNight).toFixed(0)}
                  </div>
                  <div className="text-xs text-muted-foreground">per night</div>
                </div>
              </div>
              
              {hotel.guestRating && (
                <div className="flex items-center gap-2 text-xs">
                  <div className="flex items-center gap-1 bg-primary/10 text-primary px-2 py-1 rounded">
                    <Star className="h-3 w-3 fill-primary" />
                    <span className="font-semibold">{hotel.guestRating}</span>
                  </div>
                  <span className="text-muted-foreground">Guest Rating</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Bed className="h-3 w-3" />
                <span>{hotel.roomType}</span>
              </div>
              
              {hotel.distanceFromCenter && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3" />
                  <span>{hotel.distanceFromCenter} from center</span>
                </div>
              )}
              
              {hotel.breakfastIncluded !== undefined && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Utensils className="h-3 w-3" />
                  <span>{hotel.breakfastIncluded ? 'Breakfast included' : 'Breakfast not included'}</span>
                </div>
              )}
            </div>

            {hotel.amenities && hotel.amenities.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {hotel.amenities.slice(0, 4).map((amenity, index) => {
                  const IconComponent = amenityIcons[amenity] || Hotel;
                  return (
                    <div key={index} className="flex items-center gap-1 text-xs bg-muted px-2 py-1 rounded">
                      <IconComponent className="h-3 w-3 text-primary" />
                      <span>{amenity}</span>
                    </div>
                  );
                })}
                {hotel.amenities.length > 4 && (
                  <div className="text-xs text-muted-foreground px-2 py-1">
                    +{hotel.amenities.length - 4} more
                  </div>
                )}
              </div>
            )}
            
            <div className="flex gap-2 pt-2">
              <Button 
                variant="outline" 
                size="sm" 
                className="flex-1"
                onClick={() => setShowDetails(true)}
              >
                View Details
              </Button>
              {onSelect && (
                <Button 
                  variant={isSelected ? "default" : "secondary"}
                  size="sm" 
                  className="flex-1"
                  onClick={() => onSelect(hotel)}
                >
                  {isSelected ? "Selected ✓" : "Select"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </Card>

      <Dialog open={showDetails} onOpenChange={setShowDetails}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Hotel className="h-5 w-5 text-primary" />
              {hotel.name}
            </DialogTitle>
            <DialogDescription>
              Complete hotel information and pricing details
            </DialogDescription>
          </DialogHeader>
          
            <div className="space-y-4 pb-4">
            {images.length > 1 ? (
              <Carousel className="w-full" opts={{ loop: true }}>
                <CarouselContent>
                  {images.map((image, index) => (
                    <CarouselItem key={index}>
                      <div className="relative w-full h-64 rounded-lg overflow-hidden">
                        <img
                          src={image}
                          alt={`${hotel.name} - Image ${index + 1}`}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.currentTarget.src = defaultImage;
                          }}
                        />
                      </div>
                    </CarouselItem>
                  ))}
                </CarouselContent>
                <CarouselPrevious className="left-4 bg-background/90 hover:bg-background border-0" />
                <CarouselNext className="right-4 bg-background/90 hover:bg-background border-0" />
              </Carousel>
            ) : (
              <div className="relative w-full h-64 rounded-lg overflow-hidden">
                <img
                  src={images[0]}
                  alt={hotel.name}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.src = defaultImage;
                  }}
                />
              </div>
            )}

            {hotel.description && (
              <div className="bg-muted/50 p-4 rounded-lg">
                <p className="text-sm text-muted-foreground">{hotel.description}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              {hotel.stars && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <Star className="h-4 w-4 text-primary" />
                    <span className="font-semibold">Rating:</span>
                  </div>
                  <div className="flex items-center gap-1 pl-6">
                    {[...Array(hotel.stars)].map((_, i) => (
                      <Star key={i} className="h-3 w-3 fill-primary text-primary" />
                    ))}
                  </div>
                </div>
              )}

              {hotel.guestRating && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <Star className="h-4 w-4 text-primary" />
                    <span className="font-semibold">Guest Rating:</span>
                  </div>
                  <p className="text-sm text-muted-foreground pl-6">{hotel.guestRating}/5.0</p>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm">
                  <Bed className="h-4 w-4 text-primary" />
                  <span className="font-semibold">Room Type:</span>
                </div>
                <p className="text-sm text-muted-foreground pl-6">{hotel.roomType}</p>
              </div>

              {hotel.location && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <MapPin className="h-4 w-4 text-primary" />
                    <span className="font-semibold">Location:</span>
                  </div>
                  <p className="text-sm text-muted-foreground pl-6">{hotel.location}</p>
                </div>
              )}

              {hotel.distanceFromCenter && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <MapPin className="h-4 w-4 text-primary" />
                    <span className="font-semibold">Distance:</span>
                  </div>
                  <p className="text-sm text-muted-foreground pl-6">{hotel.distanceFromCenter}</p>
                </div>
              )}

              {hotel.checkIn && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <Clock className="h-4 w-4 text-primary" />
                    <span className="font-semibold">Check-in:</span>
                  </div>
                  <p className="text-sm text-muted-foreground pl-6">{hotel.checkIn}</p>
                </div>
              )}

              {hotel.checkOut && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <Clock className="h-4 w-4 text-primary" />
                    <span className="font-semibold">Check-out:</span>
                  </div>
                  <p className="text-sm text-muted-foreground pl-6">{hotel.checkOut}</p>
                </div>
              )}

              {hotel.breakfastIncluded !== undefined && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <Utensils className="h-4 w-4 text-primary" />
                    <span className="font-semibold">Breakfast:</span>
                  </div>
                  <p className="text-sm text-muted-foreground pl-6">
                    {hotel.breakfastIncluded ? 'Included' : 'Not included'}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-primary" />
                  <span className="font-semibold">Currency:</span>
                </div>
                <p className="text-sm text-muted-foreground pl-6">{hotel.currency}</p>
              </div>
            </div>

            {hotel.amenities && hotel.amenities.length > 0 && (
              <div className="border-t pt-4">
                <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                  <Hotel className="h-4 w-4 text-primary" />
                  Amenities
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  {hotel.amenities.map((amenity, index) => {
                    const IconComponent = amenityIcons[amenity] || Hotel;
                    return (
                      <div key={index} className="flex items-center gap-2 text-sm">
                        <IconComponent className="h-4 w-4 text-primary flex-shrink-0" />
                        <span className="text-muted-foreground">{amenity}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {hotel.cancellationPolicy && (
              <div className="border-t pt-4">
                <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                  <X className="h-4 w-4 text-primary" />
                  Cancellation Policy
                </h4>
                <p className="text-sm text-muted-foreground">{hotel.cancellationPolicy}</p>
              </div>
            )}

            <div className="border-t pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Price per night</p>
                  <p className="text-3xl font-bold text-secondary">
                    £{parseFloat(hotel.pricePerNight).toFixed(2)}
                  </p>
                </div>
                <Button size="lg">Book Now</Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default RealHotelCard;
